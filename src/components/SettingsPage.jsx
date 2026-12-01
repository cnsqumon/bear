'use client';

import { useState, useEffect } from 'react';
import { Form, Input, Button, Typography, Checkbox, message, Card, Modal } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import api from '../lib/api';

const ALL_REIMBURSEMENT_TYPES = [
  '采购费', '通讯费', '团建费', '交通费', '差旅费',
  '招待费', '快递费', '服务费', '推广费', '其他', '其他A',
];

const { Title } = Typography;

export default function SettingsPage({ onBack }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [pickingArchiveDir, setPickingArchiveDir] = useState(false);
  const [updateVersion, setUpdateVersion] = useState(null);
  const [updating, setUpdating] = useState(false);
  const deleteSourceAfterExport = Form.useWatch('deleteSourceAfterExport', form);

  useEffect(() => {
    async function loadConfig() {
      try {
        const result = await api.loadConfig();
        if (result.success && result.data) {
          form.setFieldsValue(result.data);
        }
      } catch (error) {
        message.error('加载配置失败');
      } finally {
        setInitialLoading(false);
      }
    }
    loadConfig();
  }, [form]);

  const handleSelectArchiveDir = async () => {
    setPickingArchiveDir(true);
    try {
      const dir = await api.selectDirectory();
      if (dir) {
        form.setFieldsValue({ archiveDir: dir });
      }
    } catch (error) {
      message.error('选择目录失败');
    } finally {
      setPickingArchiveDir(false);
    }
  };

  const handleSave = async (values) => {
    setLoading(true);
    try {
      const result = await api.saveConfig(values);
      if (result.success) {
        message.success('保存成功');
      } else {
        message.error(result.error || '保存失败');
      }
    } catch (error) {
      message.error('保存配置失败');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckUpdate = async () => {
    setUpdating(true);
    try {
      const version = await api.checkUpdate();
      if (version) setUpdateVersion(version);
      else message.info('当前已是最新版本');
    } catch (error) {
      message.error(`检查更新失败：${error}`);
    } finally {
      setUpdating(false);
    }
  };

  const handleInstallUpdate = async () => {
    setUpdating(true);
    try {
      await api.installUpdate(updateVersion);
      setUpdateVersion(null);
    } catch (error) {
      message.error(`更新失败：${error}`);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="min-h-screen p-6" style={{ backgroundColor: '#f5f5f5' }}>
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center mb-6">
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={onBack}
            className="mr-3"
            disabled={updating}
          >
            返回
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            设置
          </Title>
          <Button className="ml-auto" onClick={handleCheckUpdate} loading={updating}>
            检查更新
          </Button>
        </div>

        <Modal
          open={updateVersion !== null}
          title={`发现新版本 v${updateVersion}`}
          okText={updating ? '正在下载并安装' : '下载并安装'}
          cancelText="稍后"
          confirmLoading={updating}
          cancelButtonProps={{ disabled: updating }}
          closable={!updating}
          keyboard={!updating}
          maskClosable={false}
          onOk={handleInstallUpdate}
          onCancel={() => setUpdateVersion(null)}
        >
          更新将重启应用。请先保存设置，并处理完当前发票。
        </Modal>

        <Card loading={initialLoading}>
          <Form
            form={form}
            layout="vertical"
            onFinish={handleSave}
            initialValues={{
              name: '',
              reimbursementTypes: [...ALL_REIMBURSEMENT_TYPES],
              deleteSourceAfterExport: false,
              onlyCatering: false,
              archiveDir: null,
            }}
          >
            <Form.Item
              label="姓名"
              name="name"
              extra="用于导出 ZIP 文件命名"
            >
              <Input placeholder="请输入姓名" />
            </Form.Item>

            <Form.Item
              label="常用报销类型"
              name="reimbursementTypes"
              extra="导出时仅展示已勾选的报销类型"
            >
              <Checkbox.Group options={ALL_REIMBURSEMENT_TYPES} />
            </Form.Item>

            <Form.Item
              name="deleteSourceAfterExport"
              valuePropName="checked"
              extra="导出成功后自动删除用到的 PDF 源文件"
            >
              <Checkbox>导出后删除源发票</Checkbox>
            </Form.Item>

            {deleteSourceAfterExport && (
              <Form.Item
                label="归档发票目录"
                name="archiveDir"
                extra="设置后，导出时将发票移动到此目录而非删除"
              >
                <div className="flex gap-2">
                  <Input
                    value={form.getFieldValue('archiveDir') || ''}
                    placeholder="未设置（将直接删除发票）"
                    readOnly
                  />
                  <Button onClick={handleSelectArchiveDir} loading={pickingArchiveDir}>
                    选择
                  </Button>
                </div>
              </Form.Item>
            )}

            <Form.Item
              name="onlyCatering"
              valuePropName="checked"
              extra="导入发票并完成 OCR 识别后，自动移除非餐饮发票"
            >
              <Checkbox>仅餐饮发票</Checkbox>
            </Form.Item>

            <Form.Item>
              <Button type="primary" htmlType="submit" loading={loading}>
                保存
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </div>
    </div>
  );
}
