'use client';

import { useState, useEffect } from 'react';
import { Form, Input, Select, Switch, Button, Typography, Checkbox, Divider, message, Card, Space } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';

const ALL_REIMBURSEMENT_TYPES = [
  '采购费', '通讯费', '团建费', '交通费', '差旅费',
  '招待费', '快递费', '服务费', '推广费', '其他',
];

const { Title } = Typography;

export default function SettingsPage({ onBack }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  useEffect(() => {
    async function loadConfig() {
      try {
        const result = await window.electronAPI.loadOcrConfig();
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

  const handleSave = async (values) => {
    setLoading(true);
    try {
      const result = await window.electronAPI.saveOcrConfig(values);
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

  return (
    <div className="min-h-screen p-6" style={{ backgroundColor: '#f5f5f5' }}>
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center mb-6">
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={onBack}
            className="mr-3"
          >
            返回
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            设置
          </Title>
        </div>

        <Card loading={initialLoading}>
          <Form
            form={form}
            layout="vertical"
            onFinish={handleSave}
            initialValues={{
              provider: 'tencent',
              secretId: '',
              secretKey: '',
              autoOcr: false,
              name: '',
              reimbursementTypes: [...ALL_REIMBURSEMENT_TYPES],
            }}
          >
            <Title level={5} style={{ marginTop: 0 }}>基本信息</Title>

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

            <Divider />

            <Title level={5} style={{ marginTop: 0 }}>OCR 服务配置</Title>

            <Form.Item
              label="OCR 服务商"
              name="provider"
            >
              <Select>
                <Select.Option value="tencent">腾讯云</Select.Option>
              </Select>
            </Form.Item>

            <Form.Item
              label="SecretId"
              name="secretId"
            >
              <Input placeholder="请输入腾讯云 SecretId" />
            </Form.Item>

            <Form.Item
              label="SecretKey"
              name="secretKey"
            >
              <Input.Password placeholder="请输入腾讯云 SecretKey" />
            </Form.Item>

            <Form.Item
              label="自动 OCR 识别"
              name="autoOcr"
              valuePropName="checked"
              extra="开启后，选择文件时将自动对缺少信息的发票发起 OCR 识别"
            >
              <Switch />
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
